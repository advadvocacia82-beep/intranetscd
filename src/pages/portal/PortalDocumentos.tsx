import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, FolderOpen, Download, FileText, Image as ImageIcon, File } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

function iconFor(mime: string | null) {
  if (!mime) return File;
  if (mime.includes("pdf")) return FileText;
  if (mime.includes("image")) return ImageIcon;
  return File;
}

export default function PortalDocumentos() {
  const { cliente, loading: clienteLoading } = usePortalCliente();

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["portal-docs-v", cliente?.id],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portal_documentos" as any)
        .select("*")
        .eq("portal_cliente_id", cliente!.id)
        .eq("autorizado", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const baixar = async (doc: any) => {
    try {
      const { data, error } = await supabase.storage
        .from("portal-documentos")
        .createSignedUrl(doc.storage_path, 60);
      if (error) throw error;
      window.open(data.signedUrl, "_blank");
    } catch (e: any) {
      toast.error(e.message || "Erro ao gerar link");
    }
  };

  if (clienteLoading || isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-3">
          <FolderOpen className="w-8 h-8 text-primary" aria-hidden />
          Documentos
        </h1>
        <p className="text-base text-muted-foreground mt-2">Documentos autorizados pelo escritório.</p>
      </div>

      {docs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <FolderOpen size={56} className="mb-4 opacity-30" aria-hidden />
          <p className="text-lg font-medium">Nenhum documento disponível</p>
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map((doc: any) => {
            const Icon = iconFor(doc.mime_type);
            return (
              <Card key={doc.id}>
                <CardContent className="p-4 flex items-center gap-4">
                  <div className="p-3 rounded-lg bg-primary/10">
                    <Icon className="w-6 h-6 text-primary" aria-hidden />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-base truncate">{doc.nome}</p>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(doc.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                      {doc.origem && ` · ${doc.origem}`}
                    </p>
                  </div>
                  <Button variant="outline" onClick={() => baixar(doc)}>
                    <Download className="w-4 h-4 mr-2" /> Baixar
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
