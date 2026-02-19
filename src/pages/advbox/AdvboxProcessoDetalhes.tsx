import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, Scale, FileText, Clock, Newspaper } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdvboxLawsuitById, useAdvboxHistory, useAdvboxMovements, useAdvboxPublications } from "@/hooks/useAdvbox";

export default function AdvboxProcessoDetalhes() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data: lawsuit, isLoading } = useAdvboxLawsuitById(id);
  const { data: historyData, isLoading: histLoading } = useAdvboxHistory(id);
  const { data: movementsData, isLoading: movLoading } = useAdvboxMovements(id);
  const { data: pubsData, isLoading: pubLoading } = useAdvboxPublications(id);

  const history = historyData?.data || historyData || [];
  const movements = movementsData?.data || movementsData || [];
  const publications = pubsData?.data || pubsData || [];

  if (isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>;
  }

  if (!lawsuit) {
    return <div className="text-center py-20 text-muted-foreground">Processo não encontrado</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/advbox/processos")}><ArrowLeft className="w-4 h-4 mr-1" />Voltar</Button>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Scale className="w-7 h-7 text-primary" />
          Processo {lawsuit.process_number || `#${id}`}
        </h1>
      </div>

      {/* Info */}
      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            <div><span className="text-muted-foreground block text-xs">Tipo</span><Badge variant="outline">{lawsuit.type || "—"}</Badge></div>
            <div><span className="text-muted-foreground block text-xs">Grupo</span>{lawsuit.group || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Fase</span>{lawsuit.stage || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Passo</span>{lawsuit.step || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Responsável</span>{lawsuit.responsible || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Data Processo</span>{lawsuit.process_date || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Protocolo</span>{lawsuit.protocol_number || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Pasta</span>{lawsuit.folder || "—"}</div>
            <div><span className="text-muted-foreground block text-xs">Honorários (Esperado)</span>R$ {lawsuit.fees_expec?.toLocaleString("pt-BR") || "0"}</div>
            <div><span className="text-muted-foreground block text-xs">Honorários (Recebido)</span>R$ {lawsuit.fees_money?.toLocaleString("pt-BR") || "0"}</div>
          </div>
          {lawsuit.customers?.length > 0 && (
            <div className="mt-4">
              <span className="text-xs text-muted-foreground">Clientes:</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {lawsuit.customers.map((c: any) => (
                  <Badge key={c.customer_id} variant="secondary">{c.name} {c.identification ? `(${c.identification})` : ""}</Badge>
                ))}
              </div>
            </div>
          )}
          {lawsuit.notes && <p className="mt-3 text-sm text-muted-foreground">{lawsuit.notes}</p>}
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="history">
        <TabsList>
          <TabsTrigger value="history" className="flex items-center gap-1"><Clock className="w-4 h-4" />Histórico</TabsTrigger>
          <TabsTrigger value="movements" className="flex items-center gap-1"><FileText className="w-4 h-4" />Movimentações</TabsTrigger>
          <TabsTrigger value="publications" className="flex items-center gap-1"><Newspaper className="w-4 h-4" />Publicações</TabsTrigger>
        </TabsList>

        <TabsContent value="history">
          <Card>
            <CardHeader><CardTitle className="text-sm">Histórico</CardTitle></CardHeader>
            <CardContent>
              {histLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : (
                Array.isArray(history) && history.length > 0 ? (
                  <div className="space-y-3">
                    {history.map((h: any, i: number) => (
                      <div key={i} className="border-l-2 border-primary/30 pl-4 py-1">
                        <p className="text-sm">{h.description || h.text || JSON.stringify(h)}</p>
                        {h.created_at && <p className="text-xs text-muted-foreground mt-1">{h.created_at}</p>}
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-muted-foreground text-center py-4">Nenhum registro encontrado</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movements">
          <Card>
            <CardHeader><CardTitle className="text-sm">Movimentações</CardTitle></CardHeader>
            <CardContent>
              {movLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : (
                Array.isArray(movements) && movements.length > 0 ? (
                  <div className="space-y-3">
                    {movements.map((m: any, i: number) => (
                      <div key={i} className="border-l-2 border-amber-500/30 pl-4 py-1">
                        <p className="text-sm font-medium">{m.title || m.description || m.text || "Movimentação"}</p>
                        <p className="text-xs text-muted-foreground">{m.content || m.details || ""}</p>
                        {m.date && <p className="text-xs text-muted-foreground mt-1">{m.date}</p>}
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-muted-foreground text-center py-4">Nenhuma movimentação encontrada</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="publications">
          <Card>
            <CardHeader><CardTitle className="text-sm">Publicações</CardTitle></CardHeader>
            <CardContent>
              {pubLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : (
                Array.isArray(publications) && publications.length > 0 ? (
                  <div className="space-y-3">
                    {publications.map((p: any, i: number) => (
                      <div key={i} className="border-l-2 border-blue-500/30 pl-4 py-1">
                        <p className="text-sm">{p.content || p.text || p.description || JSON.stringify(p)}</p>
                        {p.date && <p className="text-xs text-muted-foreground mt-1">{p.date}</p>}
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-muted-foreground text-center py-4">Nenhuma publicação encontrada</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
