import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Trash2, Download } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

export default function DocumentosAdmin() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ["portal-admin-docs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_documentos" as any)
        .select("*, portal_clientes(nome)")
        .order("created_at", { ascending: false })
        .limit(200);
      return (data || []) as any[];
    },
  });

  const remover = async (d: any) => {
    if (!confirm(`Remover ${d.nome}?`)) return;
    await supabase.storage.from("portal-documentos").remove([d.storage_path]);
    await supabase.from("portal_documentos" as any).delete().eq("id", d.id);
    toast.success("Documento removido");
    qc.invalidateQueries({ queryKey: ["portal-admin-docs"] });
  };

  const baixar = async (d: any) => {
    const { data } = await supabase.storage.from("portal-documentos").createSignedUrl(d.storage_path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Faça upload de documentos pela aba "Clientes" → ações. Aqui você vê e gerencia todos os documentos disponibilizados.</p>
      <Card>
        <CardContent className="p-0">
          {isLoading ? <div className="p-6 space-y-2">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> :
           data.length === 0 ? <p className="text-center text-muted-foreground py-12">Nenhum documento cadastrado.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Documento</TableHead><TableHead>Cliente</TableHead><TableHead>Autorizado</TableHead><TableHead>Enviado</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {data.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.nome}</TableCell>
                    <TableCell>{d.portal_clientes?.nome || "—"}</TableCell>
                    <TableCell>{d.autorizado ? "Sim" : "Não"}</TableCell>
                    <TableCell className="text-xs">{format(new Date(d.created_at), "dd/MM/yy")}</TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button size="icon" variant="ghost" onClick={() => baixar(d)}><Download className="w-4 h-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => remover(d)}><Trash2 className="w-4 h-4" /></Button>
                    </TableCell>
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
