import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";

export default function LogsPortal() {
  const { data = [], isLoading } = useQuery({
    queryKey: ["portal-admin-logs"],
    queryFn: async () => {
      const { data } = await supabase.from("portal_logs" as any).select("*").order("created_at", { ascending: false }).limit(300);
      return (data || []) as any[];
    },
  });

  return (
    <Card>
      <CardContent className="p-0">
        {isLoading ? <div className="p-6 space-y-2">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> :
         data.length === 0 ? <p className="text-center text-muted-foreground py-12">Sem logs registrados.</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Ação</TableHead><TableHead>Cliente</TableHead><TableHead>Detalhes</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="text-xs whitespace-nowrap">{format(new Date(l.created_at), "dd/MM HH:mm:ss")}</TableCell>
                  <TableCell><Badge variant="outline">{l.acao}</Badge></TableCell>
                  <TableCell className="font-mono text-xs">{l.portal_cliente_id?.slice(0, 8) ?? "—"}</TableCell>
                  <TableCell className="max-w-md truncate text-xs text-muted-foreground">{JSON.stringify(l.detalhes || {})}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
