import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Scale, FolderOpen, ChevronRight, MessageCircle, RefreshCw, Clock } from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PORTAL_WHATSAPP_URL } from "@/config/portal";
import { toast } from "sonner";

const WA_LINK = `${PORTAL_WHATSAPP_URL}?text=${encodeURIComponent("Olá! Preciso de ajuda com meu processo.")}`;

export default function PortalProcessos() {
  const { cliente, loading: clienteLoading, refetch: refetchCliente } = usePortalCliente();
  const qc = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const [erroSync, setErroSync] = useState(false);

  const { data: processos = [], isLoading, isError, refetch: refetchProcessos } = useQuery({
    queryKey: ["portal-processos-v", cliente?.id],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portal_processos_vinculados" as any)
        .select("*, portal_movimentacoes(texto_original, texto_traduzido, data_movimentacao)")
        .eq("portal_cliente_id", cliente!.id)
        .eq("arquivado", false)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      // Basta o CNJ válido: processos recém-vinculados podem ainda não ter
      // andamentos publicados e devem aparecer com a situação atual.
      return ((data || []) as any[])
        .filter((p) => String(p.numero_processo || "").replace(/\D/g, "").length === 20)
        .map((p) => {
          const movs = [...(p.portal_movimentacoes || [])].sort(
            (a: any, b: any) =>
              new Date(b.data_movimentacao || 0).getTime() - new Date(a.data_movimentacao || 0).getTime(),
          );
          return { ...p, ultimoAndamento: movs[0] ?? null, totalAndamentos: movs.length };
        });


    },
  });

  const sincronizar = async () => {
    if (!cliente?.id || syncing) return;
    setSyncing(true);
    setErroSync(false);
    try {
      const { data, error } = await supabase.functions.invoke("portal-sync-processos", {
        body: { portal_cliente_id: cliente.id },
      });
      if (error || (data as any)?.error) {
        // Erro técnico fica apenas no log; o cliente vê mensagem simples.
        console.error("[portal] sync processos", {
          portal_cliente_id: cliente.id,
          erro: (data as any)?.error || error?.message,
          quando: new Date().toISOString(),
        });
        throw new Error("tecnico");
      }
      toast.success("Processos atualizados");
      await Promise.all([refetchCliente(), refetchProcessos()]);
      qc.invalidateQueries({ queryKey: ["portal-home-count"] });
    } catch {
      setErroSync(true);
      toast.error("Não foi possível atualizar seus processos agora. Tente novamente em alguns instantes.");
    } finally {
      setSyncing(false);
    }
  };

  const ultimaSync = cliente?.ultima_sincronizacao_advbox ? new Date(cliente.ultima_sincronizacao_advbox) : null;
  const houveErro = erroSync || isError;
  // Só mostra "Sincronizando" durante uma sincronização em andamento — nunca de forma infinita.
  const mostrarSincronizando = syncing;


  if (clienteLoading || isLoading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-7 h-7 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-display font-bold text-foreground flex items-center gap-2">
            <Scale className="w-5 h-5 text-primary" aria-hidden />
            Meus Processos
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">Andamento em linguagem simples.</p>
        </div>
        <Button size="sm" variant="outline" onClick={sincronizar} disabled={syncing} className="h-9 shrink-0">
          {syncing ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1.5" />}
          Atualizar
        </Button>
      </div>

      {/* Status da sincronização */}
      <Card className="p-3 flex items-center gap-3 bg-muted/40">
        <Clock className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden />
        <div className="flex-1 min-w-0 text-xs">
          {mostrarSincronizando ? (
            <p className="text-foreground">Sincronizando seus processos…</p>
          ) : houveErro ? (
            <p className="text-destructive">
              Não foi possível atualizar seus processos agora. Tente novamente em alguns instantes.
            </p>
          ) : ultimaSync ? (
            <p className="text-muted-foreground">
              Última atualização: {formatDistanceToNow(ultimaSync, { locale: ptBR, addSuffix: true })}
            </p>
          ) : (
            <p className="text-muted-foreground">Toque em “Atualizar” para buscar seus processos.</p>
          )}
        </div>
      </Card>

      {processos.length === 0 ? (
        <Card className="p-5 text-center space-y-3">
          <div className="mx-auto w-14 h-14 rounded-full bg-muted flex items-center justify-center">
            <FolderOpen size={26} className="text-muted-foreground" aria-hidden />
          </div>
          <div className="space-y-1.5">
            <p className="text-base font-semibold">
              {mostrarSincronizando
                ? "Sincronizando seus processos…"
                : houveErro
                  ? "Não foi possível carregar seus processos agora."
                  : "Nenhum processo ativo encontrado."}
            </p>
            <p className="text-xs text-muted-foreground">
              {mostrarSincronizando
                ? "Isso pode levar alguns instantes na primeira vez."
                : houveErro
                  ? "Tente novamente em alguns instantes."
                  : "Processos arquivados ou encerrados não aparecem aqui. Se acredita que deveria ter processos ativos, fale com o escritório."}
            </p>
          </div>

          <Button asChild size="sm" className="h-10 bg-[#25D366] hover:bg-[#20bd5a] text-white">
            <a href={WA_LINK} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="w-4 h-4 mr-1.5" /> Falar com o Escritório
            </a>
          </Button>
        </Card>
      ) : (
        <div className="grid gap-2.5">
          {processos.map((p: any) => (
            <Link key={p.id} to={`/portal-cliente/processo/${p.id}`} className="block focus:outline-none focus:ring-2 focus:ring-primary rounded-xl">
              <Card className="p-3.5 hover:border-primary transition-colors active:scale-[0.99]">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                    <Scale className="w-4 h-4 text-primary" aria-hidden />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <h3 className="font-semibold text-sm text-foreground leading-snug break-words">
                      {p.nome_simples || p.tipo_acao || p.numero_processo || "Processo"}
                    </h3>
                    <p className="text-xs text-muted-foreground break-all">Nº {p.numero_processo || "—"}</p>
                    <div className="flex flex-wrap gap-1">
                      {(p.status_amigavel || p.status) && (
                        <Badge className="text-[10px] h-5">{p.status_amigavel || p.status}</Badge>
                      )}
                      {p.tribunal && <Badge variant="outline" className="text-[10px] h-5">{p.tribunal}</Badge>}
                    </div>
                    {p.ultimoAndamento ? (
                      <p className="text-[11px] text-muted-foreground line-clamp-2">
                        Último andamento
                        {p.ultimoAndamento.data_movimentacao
                          ? ` (${format(new Date(p.ultimoAndamento.data_movimentacao), "dd/MM/yy", { locale: ptBR })})`
                          : ""}
                        : {p.ultimoAndamento.texto_traduzido || p.ultimoAndamento.texto_original || "—"}
                      </p>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">Sem andamentos publicados ainda.</p>
                    )}

                    {p.updated_at && (
                      <p className="text-[10px] text-muted-foreground">
                        Atualizado {format(new Date(p.updated_at), "dd/MM/yy", { locale: ptBR })}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
