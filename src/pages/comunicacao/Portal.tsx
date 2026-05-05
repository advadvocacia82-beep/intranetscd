import { Globe, Users, MessageSquare, FileText, Clock } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

// Onda 4 — Painel admin de métricas do Portal do Cliente
export default function PortalCliente() {
  const { data, isLoading } = useQuery({
    queryKey: ["portal-metrics"],
    queryFn: async () => {
      const [clientes, msgs, docs] = await Promise.all([
        supabase.from("crm_clientes").select("id,nome,email,last_seen_at,created_at").order("last_seen_at", { ascending: false, nullsFirst: false }).limit(50),
        supabase.from("messages").select("id", { count: "exact", head: true }).eq("read", false),
        supabase.from("client_documents" as any).select("id", { count: "exact", head: true }),
      ]);
      return {
        clientes: clientes.data ?? [],
        totalClientes: clientes.data?.length ?? 0,
        msgsPendentes: msgs.count ?? 0,
        totalDocs: (docs as any).count ?? 0,
      };
    },
  });

  const kpis = [
    { icon: Users, label: "Clientes ativos", value: data?.totalClientes ?? 0 },
    { icon: MessageSquare, label: "Mensagens pendentes", value: data?.msgsPendentes ?? 0 },
    { icon: FileText, label: "Documentos compartilhados", value: data?.totalDocs ?? 0 },
    { icon: Clock, label: "Sessões recentes", value: data?.clientes.filter((c: any) => c.last_seen_at).length ?? 0 },
  ];

  return (
    <ModulePage title="Portal do Cliente" description="Métricas e atividade do portal externo" icon={Globe}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map(k => (
          <Card key={k.label}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10 text-primary"><k.icon size={20} /></div>
              <div><p className="text-xs text-muted-foreground">{k.label}</p><p className="text-xl font-bold">{k.value}</p></div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>Últimos acessos</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-48 w-full" /> : !data?.clientes.length ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Sem clientes registrados.</p>
          ) : (
            <Table>
              <TableHeader><TableRow><TableHead>Cliente</TableHead><TableHead>Email</TableHead><TableHead>Último acesso</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.clientes.map((c: any) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.nome}</TableCell>
                    <TableCell className="text-muted-foreground">{c.email}</TableCell>
                    <TableCell>{c.last_seen_at ? format(new Date(c.last_seen_at), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </ModulePage>
  );
}
