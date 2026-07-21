import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Scale, FolderOpen, ChevronRight, MessageCircle } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PORTAL_WHATSAPP_URL } from "@/config/portal";

const WA_LINK = `${PORTAL_WHATSAPP_URL}?text=${encodeURIComponent("Olá! Preciso de ajuda com meu processo.")}`;

export default function PortalProcessos() {
  const { cliente, loading: clienteLoading } = usePortalCliente();

  const { data: processos = [], isLoading } = useQuery({
    queryKey: ["portal-processos-v", cliente?.id],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portal_processos_vinculados" as any)
        .select("*, portal_movimentacoes(count)")
        .eq("portal_cliente_id", cliente!.id)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      // Somente processos com CNJ válido (20 dígitos) e pelo menos 1 andamento no ADVBox
      return ((data || []) as any[]).filter((p) => {
        const cnj = String(p.numero_processo || "").replace(/\D/g, "");
        const movs = p.portal_movimentacoes?.[0]?.count ?? 0;
        return cnj.length === 20 && movs > 0;
      });
    },
  });

  if (clienteLoading || isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground flex items-center gap-3">
          <Scale className="w-7 h-7 text-primary" aria-hidden />
          Meus Processos
        </h1>
        <p className="text-base text-muted-foreground mt-1">
          Acompanhe o andamento de cada caso em linguagem simples.
        </p>
      </div>

      {processos.length === 0 ? (
        <Card className="p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center">
            <FolderOpen size={32} className="text-muted-foreground" aria-hidden />
          </div>
          <div className="space-y-2">
            <p className="text-lg font-semibold">Você ainda não possui processos vinculados.</p>
            <p className="text-base text-muted-foreground">
              Assim que o escritório cadastrar seu processo, ele aparecerá aqui.
            </p>
            <p className="text-sm text-muted-foreground">Caso tenha dúvidas, fale conosco pelo WhatsApp.</p>
          </div>
          <Button asChild size="lg" className="w-full sm:w-auto h-12 text-base bg-[#25D366] hover:bg-[#20bd5a] text-white">
            <a href={WA_LINK} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="w-5 h-5 mr-2" /> Falar com o Escritório
            </a>
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3">
          {processos.map((p: any) => (
            <Link key={p.id} to={`/portal-cliente/processo/${p.id}`} className="block focus:outline-none focus:ring-2 focus:ring-primary rounded-2xl">
              <Card className="p-4 sm:p-5 hover:border-primary transition-colors active:scale-[0.99]">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-primary/10 shrink-0">
                    <Scale className="w-5 h-5 text-primary" aria-hidden />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <h3 className="font-semibold text-base sm:text-lg text-foreground leading-snug break-words">
                      {p.nome_simples || p.tipo_acao || p.numero_processo || "Processo"}
                    </h3>
                    <p className="text-sm text-muted-foreground break-all">Nº {p.numero_processo || "—"}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(p.status_amigavel || p.status) && (
                        <Badge className="text-xs">{p.status_amigavel || p.status}</Badge>
                      )}
                      {p.tipo_acao && <Badge variant="outline" className="text-xs">{p.tipo_acao}</Badge>}
                      {p.tribunal && <Badge variant="outline" className="text-xs">{p.tribunal}</Badge>}
                    </div>
                    {p.updated_at && (
                      <p className="text-xs text-muted-foreground">
                        Última atualização: {format(new Date(p.updated_at), "dd 'de' MMM 'de' yyyy", { locale: ptBR })}
                      </p>
                    )}
                    <Button size="sm" variant="outline" className="mt-2 h-11 w-full sm:w-auto text-sm">
                      Ver Processo <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
