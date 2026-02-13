import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Scale, FolderOpen } from "lucide-react";
import { TIPO_PROCESSO_LABELS, FASE_LABELS, STATUS_PROCESSO_LABELS } from "@/types/juridico";
import type { Processo } from "@/types/juridico";

const statusColors: Record<string, string> = {
  em_andamento: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  suspenso: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  encerrado: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  arquivado: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
};

export default function PortalProcessos() {
  const { user } = useAuth();

  const { data: processos = [], isLoading } = useQuery({
    queryKey: ["portal-processos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processos" as any)
        .select("*")
        .eq("cliente_user_id", user!.id)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as Processo[];
    },
    enabled: !!user,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Scale className="w-7 h-7 text-primary" />
          Meus Processos
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Acompanhe o andamento dos seus processos</p>
      </div>

      {processos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <FolderOpen size={48} className="mb-4 opacity-30" />
          <p className="text-lg font-medium">Nenhum processo encontrado</p>
          <p className="text-sm">Seus processos aparecerão aqui quando vinculados pelo escritório.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {processos.map((p) => (
            <Card key={p.id}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="font-semibold text-foreground">{p.titulo}</h3>
                    <p className="text-sm text-muted-foreground">Nº {p.numero_processo}</p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <Badge variant="outline" className="text-xs">{TIPO_PROCESSO_LABELS[p.tipo] || p.tipo}</Badge>
                      <Badge variant="outline" className="text-xs">{FASE_LABELS[p.fase] || p.fase}</Badge>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[p.status] || ""}`}>
                        {STATUS_PROCESSO_LABELS[p.status] || p.status}
                      </span>
                    </div>
                    {p.descricao && <p className="text-sm text-muted-foreground mt-2">{p.descricao}</p>}
                  </div>
                  <div className="text-right text-xs text-muted-foreground shrink-0">
                    {p.tribunal && <p>{p.tribunal}</p>}
                    {p.vara && <p>{p.vara}</p>}
                    {p.comarca && <p>{p.comarca}</p>}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
