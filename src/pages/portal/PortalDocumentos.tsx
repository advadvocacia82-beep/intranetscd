import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, FolderOpen, Download, FileText, Image, File } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface ClientDocument {
  id: string;
  processo_id: string;
  file_name: string;
  file_url: string;
  file_type: string | null;
  file_size: number | null;
  description: string | null;
  created_at: string;
}

function getFileIcon(type: string | null) {
  if (!type) return File;
  if (type.includes("pdf")) return FileText;
  if (type.includes("image")) return Image;
  return File;
}

function formatSize(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export default function PortalDocumentos() {
  const { user } = useAuth();

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["portal-documents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_documents" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as ClientDocument[];
    },
    enabled: !!user,
  });

  if (isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <FolderOpen className="w-7 h-7 text-primary" />
          Documentos
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Documentos compartilhados pelo escritório</p>
      </div>

      {docs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <FolderOpen size={48} className="mb-4 opacity-30" />
          <p className="text-lg font-medium">Nenhum documento encontrado</p>
          <p className="text-sm">Os documentos do seu processo aparecerão aqui.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {docs.map((doc) => {
            const Icon = getFileIcon(doc.file_type);
            return (
              <Card key={doc.id}>
                <CardContent className="p-4 flex items-center gap-4">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{doc.file_name}</p>
                    <div className="flex gap-3 text-xs text-muted-foreground mt-0.5">
                      {doc.file_size && <span>{formatSize(doc.file_size)}</span>}
                      <span>{format(new Date(doc.created_at), "dd/MM/yyyy", { locale: ptBR })}</span>
                    </div>
                    {doc.description && <p className="text-xs text-muted-foreground mt-1">{doc.description}</p>}
                  </div>
                  <Button variant="ghost" size="icon" asChild>
                    <a href={doc.file_url} target="_blank" rel="noopener noreferrer" title="Baixar">
                      <Download className="w-4 h-4" />
                    </a>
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
