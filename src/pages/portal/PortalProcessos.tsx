import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Scale, FolderOpen, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function PortalProcessos() {
  const { cliente, loading: clienteLoading } = usePortalCliente();

  const { data: processos = [], isLoading } = useQuery({
    queryKey: ["portal-processos-v", cliente?.id],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portal_processos_vinculados" as any)
        .select("*")
        .eq("portal_cliente_id", cliente!.id)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  if (clienteLoading || isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
          <Scale className="w-8 h-8 text-primary" aria-hidden />
          Meus Processos
        </h1>
        <p className="text-base text-muted-foreground mt-2">Acompanhe o andamento de cada caso em linguagem simples.</p>
      </div>

      {processos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <FolderOpen size={56} className="mb-4 opacity-30" aria-hidden />
          <p className="text-lg font-medium">Nenhum processo vinculado ainda</p>
          <p className="text-base mt-1">Assim que o escritório vincular seus processos, eles aparecerão aqui.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {processos.map((p: any) => (
            <Link key={p.id} to={`/portal/processo/${p.id}`} className="block focus:outline-none focus:ring-2 focus:ring-primary rounded-xl">
              <Card className="hover:border-primary transition-colors">
                <CardContent className="p-5 flex items-center gap-4">
                  <div className="flex-1 space-y-2">
                    <h3 className="font-semibold text-lg text-foreground">{p.nome_simples || p.tipo_acao || "Processo"}</h3>
                    <p className="text-sm text-muted-foreground">Nº {p.numero_processo || "—"}</p>
                    <div className="flex flex-wrap gap-2">
                      {p.tipo_acao && <Badge variant="outline">{p.tipo_acao}</Badge>}
                      {p.tribunal && <Badge variant="outline">{p.tribunal}</Badge>}
                      {p.fase && <Badge variant="outline">Fase: {p.fase}</Badge>}
                    </div>
                    {p.updated_at && (
                      <p className="text-xs text-muted-foreground">
                        Atualizado em {format(new Date(p.updated_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="w-6 h-6 text-muted-foreground shrink-0" aria-hidden />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
