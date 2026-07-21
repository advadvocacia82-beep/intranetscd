import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function ProcessosVinculados() {
  const [busca, setBusca] = useState("");
  const { data = [], isLoading, refetch } = useQuery({
    queryKey: ["portal-admin-processos"],
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_processos_vinculados" as any)
        .select("*, portal_clientes(nome, cpf)")
        .order("updated_at", { ascending: false })
        .limit(500);
      return (data || []) as any[];
    },
  });

  const filtered = data.filter((p) => {
    if (!busca) return true;
    const b = busca.toLowerCase();
    return (p.numero_processo || "").includes(busca) || (p.portal_clientes?.nome || "").toLowerCase().includes(b);
  });

  const remover = async (id: string) => {
    if (!confirm("Remover este vínculo?")) return;
    await supabase.from("portal_processos_vinculados" as any).delete().eq("id", id);
    toast.success("Vínculo removido");
    refetch();
  };

  return (
    <div className="space-y-4">
      <Input placeholder="Buscar por número do processo ou cliente..." value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-md" />
      <Card>
        <CardContent className="p-0">
          {isLoading ? <div className="p-6 space-y-2">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> :
           filtered.length === 0 ? <p className="text-center text-muted-foreground py-12">Nenhum processo vinculado.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Cliente</TableHead><TableHead>Número/CNJ</TableHead><TableHead>Tipo</TableHead><TableHead>Tribunal</TableHead><TableHead>Status</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {filtered.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.portal_clientes?.nome || "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{p.numero_processo || "—"}</TableCell>
                    <TableCell>{p.tipo_acao || "—"}</TableCell>
                    <TableCell>{p.tribunal || "—"}</TableCell>
                    <TableCell>{p.status ? <Badge variant="outline">{p.status}</Badge> : "—"}</TableCell>
                    <TableCell className="text-right"><Button size="icon" variant="ghost" onClick={() => remover(p.id)}><Trash2 className="w-4 h-4" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
