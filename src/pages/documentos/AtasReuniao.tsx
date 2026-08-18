import { useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useIdentidadeVisual } from "@/hooks/useIdentidadeVisual";
import { exportarDocxTimbrado, exportarPdfTimbrado } from "@/lib/papelTimbrado";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { toast } from "sonner";
import {
  FileSignature, Plus, Upload, Sparkles, Loader2, FileDown, FileType,
  Save, Search, Users, CalendarDays, Trash2, Eye,
} from "lucide-react";

interface Ata {
  id: string;
  titulo: string;
  data_reuniao: string | null;
  participantes: string[] | null;
  conteudo_markdown: string;
  transcricao_original: string | null;
  created_at: string;
}

export default function AtasReuniao() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: identidade } = useIdentidadeVisual();

  const [novaAberta, setNovaAberta] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [dataReuniao, setDataReuniao] = useState(new Date().toISOString().slice(0, 10));
  const [transcricao, setTranscricao] = useState("");
  const [gerando, setGerando] = useState(false);
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [participantes, setParticipantes] = useState<string[]>([]);
  const [busca, setBusca] = useState("");
  const [visualizando, setVisualizando] = useState<Ata | null>(null);
  const [exportando, setExportando] = useState<string | null>(null);

  const { data: atas, isLoading } = useQuery({
    queryKey: ["atas_reuniao"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atas_reuniao")
        .select("*")
        .order("data_reuniao", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Ata[];
    },
  });

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return atas ?? [];
    return (atas ?? []).filter(
      (a) =>
        a.titulo?.toLowerCase().includes(t) ||
        (a.data_reuniao ?? "").includes(t) ||
        (a.participantes ?? []).some((p) => p.toLowerCase().includes(t)),
    );
  }, [atas, busca]);

  const lerArquivo = async (file: File) => {
    try {
      if (/\.docx$/i.test(file.name)) {
        const mammoth = (await import("mammoth")).default;
        const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
        setTranscricao(value);
      } else {
        const texto = await file.text();
        // limpa marcações de tempo de .vtt / .srt
        const limpo = texto
          .replace(/^WEBVTT.*$/gim, "")
          .replace(/^\d+$/gm, "")
          .replace(/^\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->.*$/gm, "")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
        setTranscricao(limpo);
      }
      if (!titulo) setTitulo(file.name.replace(/\.[^.]+$/, ""));
      toast.success("Transcrição carregada");
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível ler o arquivo");
    }
  };

  const gerar = async () => {
    if (transcricao.trim().length < 40) {
      toast.error("Cole ou envie a transcrição da reunião");
      return;
    }
    setGerando(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-meeting-minutes", {
        body: { transcricao, titulo, data_reuniao: dataReuniao },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setRascunho((data as any).markdown);
      setParticipantes((data as any).participantes ?? []);
      toast.success("Ata gerada — revise antes de salvar");
    } catch (e: any) {
      console.error("[atas] gerar", e);
      toast.error(e?.message || "Falha ao gerar a ata");
    } finally {
      setGerando(false);
    }
  };

  const salvar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("atas_reuniao").insert({
        titulo: titulo.trim() || "Ata de reunião",
        data_reuniao: dataReuniao || null,
        participantes: participantes as any,
        conteudo_markdown: rascunho ?? "",
        transcricao_original: transcricao,
        created_by: user?.id ?? null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Ata salva");
      qc.invalidateQueries({ queryKey: ["atas_reuniao"] });
      setNovaAberta(false);
      setRascunho(null);
      setTranscricao("");
      setTitulo("");
      setParticipantes([]);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("atas_reuniao").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Ata excluída");
      qc.invalidateQueries({ queryKey: ["atas_reuniao"] });
      setVisualizando(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const exportar = async (kind: "docx" | "pdf", ata: { titulo: string; conteudo_markdown: string }) => {
    setExportando(kind);
    try {
      const payload = {
        title: ata.titulo || "Ata de reunião",
        content: ata.conteudo_markdown,
        identidade,
        usarTimbrado: true,
      };
      if (kind === "docx") await exportarDocxTimbrado(payload);
      else await exportarPdfTimbrado(payload);
      toast.success(`Arquivo ${kind.toUpperCase()} gerado`);
    } catch (e: any) {
      console.error("[atas] exportar", e);
      toast.error(e?.message || "Falha ao exportar");
    } finally {
      setExportando(null);
    }
  };

  return (
    <ModulePage
      title="Atas de Reunião"
      description="Gere a ata a partir da transcrição da reunião e baixe já com o papel timbrado do escritório."
      icon={FileSignature}
      headerAction={
        <Dialog open={novaAberta} onOpenChange={setNovaAberta}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> Nova ata</Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Nova ata de reunião</DialogTitle></DialogHeader>

            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Título</Label>
                  <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Reunião de alinhamento" />
                </div>
                <div>
                  <Label>Data da reunião</Label>
                  <Input type="date" value={dataReuniao} onChange={(e) => setDataReuniao(e.target.value)} />
                </div>
              </div>

              <Tabs defaultValue="arquivo">
                <TabsList>
                  <TabsTrigger value="arquivo">Enviar transcrição</TabsTrigger>
                  <TabsTrigger value="texto">Colar texto</TabsTrigger>
                </TabsList>
                <TabsContent value="arquivo" className="pt-3">
                  <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-8 cursor-pointer hover:border-primary/50">
                    <input
                      type="file"
                      accept=".txt,.docx,.vtt,.srt"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && lerArquivo(e.target.files[0])}
                    />
                    <Upload className="h-8 w-8 text-muted-foreground" />
                    <p className="text-sm font-medium">Clique para selecionar (.txt, .docx, .vtt, .srt)</p>
                    <p className="text-xs text-muted-foreground">Ex.: transcrição da gravação do Google Meet</p>
                  </label>
                </TabsContent>
                <TabsContent value="texto" className="pt-3">
                  <Textarea
                    rows={8}
                    value={transcricao}
                    onChange={(e) => setTranscricao(e.target.value)}
                    placeholder="Cole aqui a transcrição da reunião..."
                  />
                </TabsContent>
              </Tabs>

              {transcricao && (
                <p className="text-xs text-muted-foreground">
                  Transcrição carregada: {transcricao.length.toLocaleString("pt-BR")} caracteres
                </p>
              )}

              <Button onClick={gerar} disabled={gerando}>
                {gerando ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
                {gerando ? "Gerando ata..." : "Gerar ata com IA"}
              </Button>

              {rascunho !== null && (
                <div className="space-y-3 pt-2 border-t">
                  <Label>Revise e edite a ata antes de salvar</Label>
                  <Textarea rows={16} value={rascunho} onChange={(e) => setRascunho(e.target.value)} className="font-mono text-xs" />
                  {participantes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {participantes.map((p) => <Badge key={p} variant="secondary">{p}</Badge>)}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => salvar.mutate()} disabled={salvar.isPending}>
                      <Save className="h-4 w-4 mr-2" /> Salvar ata
                    </Button>
                    <Button variant="outline" disabled={exportando === "docx"} onClick={() => exportar("docx", { titulo, conteudo_markdown: rascunho })}>
                      {exportando === "docx" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileType className="h-4 w-4 mr-2" />} Baixar Word
                    </Button>
                    <Button variant="outline" disabled={exportando === "pdf"} onClick={() => exportar("pdf", { titulo, conteudo_markdown: rascunho })}>
                      {exportando === "pdf" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileDown className="h-4 w-4 mr-2" />} Baixar PDF
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      }
    >
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar por título, data ou participante" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>

        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}
          </div>
        ) : filtradas.length === 0 ? (
          <Card className="rounded-2xl">
            <CardContent className="p-10 text-center space-y-2">
              <FileSignature className="h-10 w-10 mx-auto text-muted-foreground" />
              <p className="font-medium">Nenhuma ata registrada</p>
              <p className="text-sm text-muted-foreground">Clique em “Nova ata” e envie a transcrição da reunião.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtradas.map((a) => (
              <Card key={a.id} className="rounded-2xl hover:shadow-md transition-shadow">
                <CardContent className="p-5 space-y-3">
                  <h3 className="font-semibold leading-tight line-clamp-2">{a.titulo}</h3>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {a.data_reuniao ? new Date(a.data_reuniao + "T12:00:00").toLocaleDateString("pt-BR") : "sem data"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {(a.participantes ?? []).length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setVisualizando(a)}>
                      <Eye className="h-3.5 w-3.5 mr-1" /> Abrir
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => exportar("docx", a)}>
                      <FileType className="h-3.5 w-3.5 mr-1" /> Word
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => exportar("pdf", a)}>
                      <FileDown className="h-3.5 w-3.5 mr-1" /> PDF
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!visualizando} onOpenChange={(o) => !o && setVisualizando(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{visualizando?.titulo}</DialogTitle></DialogHeader>
          {visualizando && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => exportar("docx", visualizando)}>
                  <FileType className="h-4 w-4 mr-2" /> Baixar Word
                </Button>
                <Button size="sm" variant="outline" onClick={() => exportar("pdf", visualizando)}>
                  <FileDown className="h-4 w-4 mr-2" /> Baixar PDF
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => excluir.mutate(visualizando.id)}>
                  <Trash2 className="h-4 w-4 mr-2" /> Excluir
                </Button>
              </div>
              <div className="rounded-xl border p-4 bg-card">
                <MarkdownRenderer content={visualizando.conteudo_markdown} />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
