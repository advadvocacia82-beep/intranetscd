import { useParams, useNavigate } from "react-router-dom";
import SentencasVinculadas from "@/components/sentencas/SentencasVinculadas";
import { ArrowLeft, Scale, FileText, Clock, XCircle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mapAdvboxLawsuit, mapAdvboxMovement } from "@/lib/advboxLocalAdapter";
import { ProcessoStatusBadge } from "@/components/advbox/ProcessoStatusBadge";
import { ChartSkeleton, TableSkeleton } from "@/components/advbox/AdvboxSkeletons";
import { EmptyState } from "@/components/advbox/EmptyState";
import { formatRelativeTime } from "@/lib/dateUtils";

export default function AdvboxProcessoDetalhes() {
  const { id } = useParams();
  const navigate = useNavigate();
  const lawsuitId = id ? Number(id) : null;

  // Processo (local)
  const lawsuitQ = useQuery({
    queryKey: ["advbox_local", "lawsuit", lawsuitId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_lawsuits")
        .select("*")
        .eq("advbox_id", lawsuitId)
        .maybeSingle();
      if (error) throw error;
      return data ? mapAdvboxLawsuit(data) : null;
    },
    enabled: !!lawsuitId,
  });

  // Movimentações deste processo (local)
  const movementsQ = useQuery({
    queryKey: ["advbox_local", "movements_by_lawsuit", lawsuitId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_movements")
        .select("*")
        .eq("lawsuit_id", lawsuitId)
        .order("date", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []).map(mapAdvboxMovement);
    },
    enabled: !!lawsuitId,
  });

  if (lawsuitQ.isLoading) {
    return <div className="p-4"><ChartSkeleton height={120} /></div>;
  }

  if (lawsuitQ.error) {
    return <EmptyState icon={XCircle} title="Erro ao carregar processo" subtitle={(lawsuitQ.error as Error).message} onRetry={() => lawsuitQ.refetch()} />;
  }

  const lawsuit = lawsuitQ.data;
  if (!lawsuit) {
    return <EmptyState icon={Scale} title="Processo não encontrado" subtitle="Este processo pode não estar sincronizado localmente. Rode uma nova sincronização em Integrações → ADVBox." />;
  }

  const history = lawsuit.__raw?.history ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="ghost" size="sm" onClick={() => navigate("/juridico/processos")}><ArrowLeft className="w-4 h-4 mr-1" />Voltar</Button>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Scale className="w-7 h-7 text-primary" />
          Processo {lawsuit.process_number || `#${id}`}
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5">via ADVBox</span>
        </h1>
      </div>

      {/* Info */}
      {lawsuitId && <SentencasVinculadas processo={lawsuitId} />}
      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            <div><span className="text-muted-foreground block text-xs">Tipo</span><ProcessoStatusBadge status={lawsuit.type} /></div>
            <div><span className="text-muted-foreground block text-xs">Grupo</span>{lawsuit.group || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Fase</span>{lawsuit.stage || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Passo</span>{lawsuit.step || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Responsável</span>{lawsuit.responsible || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Data Processo</span>{lawsuit.process_date || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Protocolo</span>{lawsuit.protocol_number || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Pasta</span>{lawsuit.folder || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Honorários (Esperado)</span>R$ {lawsuit.fees_expec?.toLocaleString("pt-BR") || "0"}</div>
            <div><span className="text-muted-foreground block text-xs">Honorários (Recebido)</span>R$ {lawsuit.fees_money?.toLocaleString("pt-BR") || "0"}</div>
            <div><span className="text-muted-foreground block text-xs">Status</span><ProcessoStatusBadge status={lawsuit.status_closure ? "Encerrado" : "Ativo"} /></div>
          </div>
          {Array.isArray(lawsuit.customers) && lawsuit.customers.length > 0 && (
            <div className="mt-4">
              <span className="text-xs text-muted-foreground">Clientes:</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {lawsuit.customers.map((c: any) => (
                  <Badge key={c.customer_id || c.name} variant="secondary">{c.name} {c.identification ? `(${c.identification})` : ""}</Badge>
                ))}
              </div>
            </div>
          )}
          {lawsuit.notes && <p className="mt-3 text-sm text-muted-foreground">{lawsuit.notes}</p>}
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="movements">
        <TabsList>
          <TabsTrigger value="movements" className="flex items-center gap-1"><FileText className="w-4 h-4" />Movimentações ({movementsQ.data?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="history" className="flex items-center gap-1"><Clock className="w-4 h-4" />Histórico (raw)</TabsTrigger>
        </TabsList>

        <TabsContent value="movements">
          <Card>
            <CardHeader><CardTitle className="text-sm">Movimentações Locais</CardTitle></CardHeader>
            <CardContent>
              {movementsQ.isLoading ? (
                <TableSkeleton rows={6} cols={3} />
              ) : (movementsQ.data?.length ?? 0) === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="Sem movimentações sincronizadas para este processo"
                  subtitle="Rode o backfill em Integrações → ADVBox para puxar o histórico completo (além do hard-block 9.900)."
                />
              ) : (
                <div className="space-y-3">
                  {movementsQ.data!.map((m) => (
                    <div key={m.id} className="border-l-2 border-amber-500/30 pl-4 py-1">
                      <p className="text-sm font-medium">{m.title || m.description || m.text || "Movimentação"}</p>
                      {m.content && <p className="text-xs text-muted-foreground mt-0.5">{m.content}</p>}
                      <p className="text-xs text-muted-foreground mt-1 tabular-nums">{formatRelativeTime(m.date)}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader><CardTitle className="text-sm">Histórico (do payload ADVBox)</CardTitle></CardHeader>
            <CardContent>
              {Array.isArray(history) && history.length > 0 ? (
                <div className="space-y-3">
                  {history.map((h: any, i: number) => (
                    <div key={i} className="border-l-2 border-primary/30 pl-4 py-1">
                      <p className="text-sm">{h.description || h.text || JSON.stringify(h)}</p>
                      {h.created_at && <p className="text-xs text-muted-foreground mt-1 tabular-nums">{formatRelativeTime(h.created_at)}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon={Clock} title="Sem histórico embutido" subtitle="Apenas o snapshot atual do processo está disponível." />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
