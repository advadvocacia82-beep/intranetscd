import { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2, ArrowLeft, Sparkles, Volume2, AlertTriangle,
  CheckCircle2, HelpCircle, Send, Info, Clock,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { usePortalCliente } from "@/hooks/usePortalCliente";

export default function PortalProcessoDetalhes() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { cliente } = usePortalCliente();
  const [duvida, setDuvida] = useState("");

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
      return rows.some((m: any) => !m.o_que_aconteceu && m.texto_original) ? 5000 : false;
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


  const traduzir = useMutation({
    mutationFn: async (movId: string) => {
      const { error } = await supabase.functions.invoke("portal-traduzir-movimentacao", { body: { movimentacao_id: movId } });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["portal-movimentacoes", id] });
      qc.invalidateQueries({ queryKey: ["portal-processo", id] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao traduzir"),
  });

  // Traduz automaticamente andamentos ainda sem explicação da IA (em fila, um por vez).
  const jaTraduzidos = useRef<Set<string>>(new Set());
  useEffect(() => {
    const pendente = movimentacoes.find(
      (m: any) => !m.o_que_aconteceu && m.texto_original && !jaTraduzidos.current.has(m.id),
    );
    if (pendente && !traduzir.isPending) {
      jaTraduzidos.current.add(pendente.id);
      traduzir.mutate(pendente.id);
    }
  }, [movimentacoes, traduzir.isPending]);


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

      <div>
        <h2 className="text-xl font-display font-bold mb-4 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" aria-hidden />
          O que está acontecendo no seu caso
        </h2>

        {loadingMov ? (
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        ) : movimentacoes.length === 0 ? (
          <p className="text-muted-foreground py-8 text-center">Ainda não há movimentações registradas.</p>
        ) : (
          <div className="space-y-4">
            {movimentacoes.map((m: any) => {
              const traduzido = !!m.o_que_aconteceu;
              const traduzindoEste = traduzir.isPending && traduzir.variables === m.id;
              return (
                <Card key={m.id} className={m.importante ? "border-primary border-2" : ""}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex flex-col gap-1">
                        <CardTitle className="text-base font-medium text-muted-foreground">
                          {m.data_movimentacao && format(new Date(m.data_movimentacao), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                        </CardTitle>
                        {m.tipo_movimentacao && (
                          <Badge variant="secondary" className="w-fit">{m.tipo_movimentacao}</Badge>
                        )}
                      </div>
                      <div className="flex gap-2">
                        {m.importante && <Badge className="bg-primary"><AlertTriangle size={12} className="mr-1" /> Importante</Badge>}
                        {m.precisa_acao && <Badge variant="destructive">Ação necessária</Badge>}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {traduzido ? (
                      <>
                        <div>
                          <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">O que aconteceu</p>
                          <p className="text-base leading-relaxed whitespace-pre-line">{m.o_que_aconteceu}</p>
                        </div>
                        {m.o_que_significa && (
                          <div>
                            <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">O que isso significa</p>
                            <p className="text-base leading-relaxed whitespace-pre-line">{m.o_que_significa}</p>
                          </div>
                        )}
                        {m.o_que_acontece_agora && (
                          <div>
                            <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">O que acontece agora</p>
                            <p className="text-base leading-relaxed whitespace-pre-line">{m.o_que_acontece_agora}</p>
                          </div>
                        )}
                        <div className={`p-3 rounded-lg flex gap-2 ${m.precisa_acao ? "bg-destructive/10 border border-destructive/30" : "bg-accent/10"}`}>
                          <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${m.precisa_acao ? "text-destructive" : "text-accent"}`} aria-hidden />
                          <p className="text-base">
                            <strong>{m.precisa_acao ? "Você precisa agir:" : "Você precisa fazer alguma coisa? Não."}</strong>{" "}
                            {m.proximo_passo || "Basta aguardar enquanto o escritório continua acompanhando."}
                          </p>
                        </div>
                        {m.observacao_importante && (
                          <div className="p-3 rounded-lg bg-muted/50 flex gap-2">
                            <Info className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" aria-hidden />
                            <p className="text-sm text-muted-foreground leading-relaxed">{m.observacao_importante}</p>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => falar(
                              [m.o_que_aconteceu, m.o_que_significa, m.o_que_acontece_agora, m.proximo_passo].filter(Boolean).join(". ")
                            )}
                          >
                            <Volume2 className="w-4 h-4 mr-2" /> Ouvir explicação
                          </Button>
                          <details className="text-sm">
                            <summary className="cursor-pointer text-muted-foreground hover:text-foreground py-1">
                              Ver texto original do tribunal
                            </summary>
                            <p className="mt-2 p-3 bg-muted/40 rounded text-sm text-muted-foreground italic whitespace-pre-line">
                              {m.texto_original}
                            </p>
                          </details>
                        </div>
                      </>
                    ) : (
                      <div className="p-4 rounded-lg bg-muted/40 border border-dashed flex items-start gap-3">
                        <Loader2 className="w-5 h-5 text-primary shrink-0 mt-0.5 animate-spin" aria-hidden />
                        <div className="space-y-2">
                          <p className="text-base">
                            Estamos preparando uma explicação simples desta movimentação.
                          </p>
                          <details className="text-sm">
                            <summary className="cursor-pointer text-muted-foreground hover:text-foreground py-1">
                              Ver texto original do tribunal
                            </summary>
                            <p className="mt-2 p-3 bg-muted/40 rounded text-sm text-muted-foreground italic whitespace-pre-line">
                              {m.texto_original}
                            </p>
                          </details>
                        </div>
                      </div>
                    )}

                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>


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
