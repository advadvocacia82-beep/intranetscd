import { useState, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2, ArrowLeft, Sparkles, Volume2, HelpCircle, Send, Clock, ChevronDown, Info,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { usePortalCliente } from "@/hooks/usePortalCliente";

export default function PortalProcessoDetalhes() {
  const { id } = useParams<{ id: string }>();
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
    // Se a explicação da última ainda estiver pendente, faz refresh leve a cada 15s
    // (é só uma leitura de banco — o portal NUNCA chama IA).
    refetchInterval: (query) => {
      const rows = (query.state.data as any[] | undefined) || [];
      const latest = rows[0];
      if (!latest) return false;
      if (latest.explicacao_status === "ok" || latest.explicacao_status === "glossario") return false;
      return 15000;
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
                <p className="text-base font-medium">{processo.status_amigavel || processo.status}</p>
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
  loadingMov, movimentacoes, mostrarTudo, setMostrarTudo, falar,
}: {
  loadingMov: boolean;
  movimentacoes: any[];
  mostrarTudo: boolean;
  setMostrarTudo: (v: boolean) => void;
  falar: (texto: string) => void;
}) {
  const asc = useMemo(() => [...movimentacoes].reverse(), [movimentacoes]);
  const total = asc.length;
  const latest = total > 0 ? asc[total - 1] : null;
  const previous = total > 1 ? asc.slice(0, -1) : [];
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

          {latest && (() => {
            const explicacaoPronta = latest.explicacao_status === "ok" || latest.explicacao_status === "glossario";
            const textoExplicacao: string | null = latest.explicacao_cliente
              || (latest.o_que_aconteceu
                ? [latest.o_que_aconteceu, latest.o_que_significa, latest.o_que_acontece_agora].filter(Boolean).join("\n\n")
                : null);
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
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {explicacaoPronta && textoExplicacao ? (
                    <>
                      <p className="text-base leading-relaxed whitespace-pre-line">{textoExplicacao}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button variant="ghost" size="sm" onClick={() => falar(textoExplicacao)}>
                          <Volume2 className="w-4 h-4 mr-2" /> Ouvir explicação
                        </Button>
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
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="p-3 rounded-lg bg-muted/40 flex gap-2">
                        <Info className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" aria-hidden />
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          Atualização recebida do tribunal. A explicação em linguagem simples estará disponível em instantes.
                        </p>
                      </div>
                      {latest.texto_original && (
                        <p className="p-3 bg-muted/20 rounded text-sm whitespace-pre-line">{latest.texto_original}</p>
                      )}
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
