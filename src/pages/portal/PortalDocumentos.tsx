import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, FolderOpen, Download, Eye, FileText, Image as ImageIcon, File, Search } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

function iconFor(mime: string | null) {
  if (!mime) return File;
  if (mime.includes("pdf")) return FileText;
  if (mime.includes("image")) return ImageIcon;
  return File;
}

function formatBytes(b?: number | null) {
  if (!b) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export default function PortalDocumentos() {
  const { cliente, loading: clienteLoading } = usePortalCliente();
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState<string>("__all__");
  const [processoId, setProcessoId] = useState<string>("__all__");

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["portal-docs-v", cliente?.id],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portal_documentos" as any)
        .select("*, portal_processos_vinculados(id, nome_simples, numero_processo)")
        .eq("portal_cliente_id", cliente!.id)
        .eq("autorizado", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const categorias = useMemo(() => {
    const set = new Set<string>();
    docs.forEach((d: any) => d.categoria && set.add(d.categoria));
    return Array.from(set).sort();
  }, [docs]);

  const processos = useMemo(() => {
    const map = new Map<string, any>();
    docs.forEach((d: any) => {
      const p = d.portal_processos_vinculados;
      if (p?.id) map.set(p.id, p);
    });
    return Array.from(map.values());
  }, [docs]);

  const filtrados = useMemo(() => {
    return docs.filter((d: any) => {
      if (categoria !== "__all__" && d.categoria !== categoria) return false;
      if (processoId !== "__all__" && d.portal_processos_vinculados?.id !== processoId) return false;
      if (busca.trim()) {
        const q = busca.toLowerCase();
        return (d.nome || "").toLowerCase().includes(q) || (d.descricao || "").toLowerCase().includes(q);
      }
      return true;
    });
  }, [docs, busca, categoria, processoId]);

  const abrir = async (doc: any, download = false) => {
    try {
      const { data, error } = await supabase.storage
        .from("portal-documentos")
        .createSignedUrl(doc.storage_path, 60, download ? { download: doc.nome } : undefined);
      if (error) throw error;
      window.open(data.signedUrl, "_blank");
    } catch (e: any) {
      toast.error(e.message || "Erro ao gerar link");
    }
  };

  if (clienteLoading || isLoading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-7 h-7 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-display font-bold text-foreground flex items-center gap-2">
          <FolderOpen className="w-5 h-5 text-primary" aria-hidden />
          Documentos
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">Arquivos autorizados pelo escritório.</p>
      </div>

      {docs.length > 0 && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar documento..." value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-9 h-10" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={categoria} onValueChange={setCategoria}>
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Categoria" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas as categorias</SelectItem>
                {categorias.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={processoId} onValueChange={setProcessoId}>
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Processo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todos os processos</SelectItem>
                {processos.map((p: any) => (
                  <SelectItem key={p.id} value={p.id}>{p.nome_simples || p.numero_processo}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {filtrados.length === 0 ? (
        <Card className="p-8 text-center">
          <FolderOpen size={40} className="mx-auto mb-3 text-muted-foreground opacity-40" aria-hidden />
          <p className="text-sm font-medium">{docs.length === 0 ? "Nenhum documento disponível" : "Nenhum documento encontrado"}</p>
        </Card>
      ) : (
        <div className="grid gap-2">
          {filtrados.map((doc: any) => {
            const Icon = iconFor(doc.mime_type);
            return (
              <Card key={doc.id} className="p-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                    <Icon className="w-4 h-4 text-primary" aria-hidden />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="font-semibold text-sm truncate">{doc.nome}</p>
                    <div className="flex flex-wrap gap-1">
                      {doc.categoria && <Badge variant="outline" className="text-[10px] h-4 px-1.5">{doc.categoria}</Badge>}
                      {doc.portal_processos_vinculados?.nome_simples && (
                        <Badge variant="secondary" className="text-[10px] h-4 px-1.5">{doc.portal_processos_vinculados.nome_simples}</Badge>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      {format(new Date(doc.created_at), "dd/MM/yy", { locale: ptBR })}
                      {doc.tamanho_bytes ? ` · ${formatBytes(doc.tamanho_bytes)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <Button size="sm" className="h-8 px-3 gap-1.5" onClick={() => abrir(doc, true)}>
                      <Download className="w-3.5 h-3.5" /> Baixar
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 px-3 gap-1.5" onClick={() => abrir(doc)}>
                      <Eye className="w-3.5 h-3.5" /> Ver
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
