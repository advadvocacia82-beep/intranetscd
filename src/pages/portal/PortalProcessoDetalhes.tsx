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
