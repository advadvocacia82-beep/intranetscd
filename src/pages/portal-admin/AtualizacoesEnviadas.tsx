import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export default function AtualizacoesEnviadas() {
  const { data = [], isLoading } = useQuery({
    queryKey: ["portal-admin-movs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_movimentacoes" as any)
        .select("*, portal_processos_vinculados(numero_processo, portal_clientes(nome))")
        .order("created_at", { ascending: false })
        .limit(200);
      return (data || []) as any[];
    },
  });

  return (
    <Card>
      <CardContent className="p-0">
        {isLoading ? <div className="p-6 space-y-2">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> :
         data.length === 0 ? <p className="text-center text-muted-foreground py-12">Nenhuma atualização enviada ainda.</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Cliente</TableHead><TableHead>Processo</TableHead><TableHead>Resumo</TableHead><TableHead>Importante</TableHead><TableHead>WhatsApp</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="text-xs whitespace-nowrap">{format(new Date(m.created_at), "dd/MM HH:mm")}</TableCell>
                  <TableCell>{m.portal_processos_vinculados?.portal_clientes?.nome || "—"}</TableCell>
                  <TableCell className="font-mono text-xs">{m.portal_processos_vinculados?.numero_processo || "—"}</TableCell>
                  <TableCell className="max-w-md truncate text-sm">{m.resumo_simples || m.texto_original}</TableCell>
                  <TableCell>{m.importante ? <Badge className="bg-amber-500">Sim</Badge> : <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell>{m.whatsapp_enviado ? <Badge className="bg-green-600">Enviado</Badge> : <Badge variant="secondary">Não</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
