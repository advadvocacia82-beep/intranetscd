import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Upload, Trash2, Star, Loader2, FileText, RefreshCw, Eye, FileQuestion } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

const ACCEPTED = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp";
const MAX_BYTES = 20 * 1024 * 1024;

type Agent = { id: string; name: string; description: string | null; icon: string | null; color: string | null };
type Doc = {
  id: string;
  agent_id: string | null;
  file_name: string | null;
  title: string | null;
  content_type: string | null;
  file_size_bytes: number | null;
  status: string;
  is_primary: boolean;
  content: string | null;
  created_at: string;
  file_url: string | null;
};

function formatSize(b: number | null) {
  if (!b) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
}

export default function ArquivosAgentes() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedAgent, setSelectedAgent] = useState<string>("");
  const [search, setSearch] = useState("");
  const [viewing, setViewing] = useState<Doc | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: agents = [] } = useQuery({
    queryKey: ["agents-for-files"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("intranet_agents")
        .select("id,name,description,icon,color")
        .order("name");
      if (error) throw error;
      return (data || []) as Agent[];
    },
  });

  useEffect(() => {
    if (!selectedAgent && agents.length > 0) setSelectedAgent(agents[0].id);
  }, [agents, selectedAgent]);

  const { data: docs = [], isLoading, refetch } = useQuery({
    queryKey: ["agent-docs", selectedAgent],
    queryFn: async () => {
      if (!selectedAgent) return [];
      const { data, error } = await supabase
        .from("ai_training_documents")
        .select("*")
        .eq("agent_id", selectedAgent)
        .order("is_primary", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as Doc[];
    },
    enabled: !!selectedAgent,
    refetchInterval: (q) => {
      const list = (q.state.data as Doc[] | undefined) || [];
      return list.some((d) => d.status === "processing") ? 3000 : false;
    },
  });

  const filtered = useMemo(
    () => docs.filter((d) => (d.file_name || d.title || "").toLowerCase().includes(search.toLowerCase())),
    [docs, search]
  );

  const upload = useMutation({
    mutationFn: async (files: FileList) => {
      if (!selectedAgent || !user) throw new Error("Selecione um agente");
      for (const file of Array.from(files)) {
        if (file.size > MAX_BYTES) {
          toast.error(`${file.name}: arquivo maior que 20MB`);
          continue;
        }
        const ext = file.name.split(".").pop() || "bin";
        const path = `${selectedAgent}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("ai-training-files")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (upErr) throw upErr;

        const { data: inserted, error: insErr } = await supabase
          .from("ai_training_documents")
          .insert({
            agent_id: selectedAgent,
            user_id: user.id,
            title: file.name,
            file_name: file.name,
            file_url: path,
            content_type: file.type || null,
            file_size_bytes: file.size,
            content_type_kind: "file",
            status: "processing",
            content: "",
          })
          .select("id")
          .single();
        if (insErr) throw insErr;

        // disparar extração (não aguarda)
        supabase.functions.invoke("extract-training-doc", {
          body: { document_id: inserted.id },
        }).catch((e) => console.error("extract failed", e));
      }
    },
    onSuccess: () => {
      toast.success("Upload iniciado — processando arquivos…");
      qc.invalidateQueries({ queryKey: ["agent-docs", selectedAgent] });
    },
    onError: (e: any) => toast.error(e?.message || "Falha no upload"),
  });

  const remove = useMutation({
    mutationFn: async (doc: Doc) => {
      if (doc.file_url) {
        await supabase.storage.from("ai-training-files").remove([doc.file_url]);
      }
      const { error } = await supabase.from("ai_training_documents").delete().eq("id", doc.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Arquivo removido");
      qc.invalidateQueries({ queryKey: ["agent-docs", selectedAgent] });
    },
  });

  const togglePrimary = useMutation({
    mutationFn: async (doc: Doc) => {
      if (!doc.is_primary) {
        // limpa os outros principais do agente
        await supabase
          .from("ai_training_documents")
          .update({ is_primary: false })
          .eq("agent_id", doc.agent_id!)
          .eq("is_primary", true);
      }
      const { error } = await supabase
        .from("ai_training_documents")
        .update({ is_primary: !doc.is_primary })
        .eq("id", doc.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agent-docs", selectedAgent] }),
  });

  const reextract = useMutation({
    mutationFn: async (doc: Doc) => {
      await supabase.from("ai_training_documents").update({ status: "processing" }).eq("id", doc.id);
      await supabase.functions.invoke("extract-training-doc", { body: { document_id: doc.id } });
    },
    onSuccess: () => {
      toast.success("Reprocessando…");
      qc.invalidateQueries({ queryKey: ["agent-docs", selectedAgent] });
    },
  });

  const selectedAgentObj = agents.find((a) => a.id === selectedAgent);

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Arquivos dos Agentes</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Envie modelos jurídicos (PDF, DOCX, TXT, imagens) e vincule-os a um agente. A IA lerá esses arquivos antes de gerar qualquer documento.
        </p>
      </div>

      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="flex-1 space-y-1">
              <label className="text-xs text-muted-foreground">Agente</label>
              <Select value={selectedAgent} onValueChange={setSelectedAgent}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Selecionar agente" />
                </SelectTrigger>
                <SelectContent>
                  {agents.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 space-y-1">
              <label className="text-xs text-muted-foreground">Buscar</label>
              <Input
                placeholder="Filtrar por nome…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="flex gap-2 pt-5">
              <input
                ref={fileRef}
                type="file"
                multiple
                accept={ACCEPTED}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    upload.mutate(e.target.files);
                    e.target.value = "";
                  }
                }}
              />
              <Button
                onClick={() => fileRef.current?.click()}
                disabled={!selectedAgent || upload.isPending}
                className="rounded-xl"
              >
                {upload.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                Enviar arquivo
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            {selectedAgentObj ? `Arquivos vinculados — ${selectedAgentObj.name}` : "Arquivos vinculados"}
            <Badge variant="secondary" className="ml-2">{filtered.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-12 text-center text-muted-foreground"><Loader2 className="h-5 w-5 mx-auto animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-2">
              <FileQuestion className="h-10 w-10 mx-auto opacity-40" />
              <p className="text-sm">Nenhum arquivo vinculado a este agente.</p>
              <p className="text-xs">Envie PDFs, DOCX, TXT ou imagens para que a IA siga seus modelos.</p>
            </div>
          ) : (
            <div className="divide-y">
              {filtered.map((d) => (
                <div key={d.id} className="flex items-center gap-3 py-3">
                  <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium truncate">{d.file_name || d.title || "Arquivo"}</span>
                      {d.is_primary && (
                        <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/30 hover:bg-amber-500/15">
                          <Star className="h-3 w-3 mr-1 fill-current" /> Principal
                        </Badge>
                      )}
                      {d.status === "processing" && (
                        <Badge variant="secondary"><Loader2 className="h-3 w-3 mr-1 animate-spin" /> Processando</Badge>
                      )}
                      {d.status === "ready" && <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/15">Pronto</Badge>}
                      {d.status === "error" && <Badge variant="destructive">Erro</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {d.content_type || "—"} · {formatSize(d.file_size_bytes)} · {d.content?.length || 0} caracteres extraídos
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" onClick={() => setViewing(d)} title="Ver conteúdo extraído">
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => togglePrimary.mutate(d)}
                      title={d.is_primary ? "Desmarcar principal" : "Marcar como principal"}
                    >
                      <Star className={`h-4 w-4 ${d.is_primary ? "fill-amber-500 text-amber-500" : ""}`} />
                    </Button>
                    {d.status === "error" && (
                      <Button size="icon" variant="ghost" onClick={() => reextract.mutate(d)} title="Reprocessar">
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        if (confirm(`Remover "${d.file_name}"?`)) remove.mutate(d);
                      }}
                      title="Remover"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{viewing?.file_name || "Conteúdo extraído"}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="h-[60vh] rounded-xl border p-4 bg-muted/30">
            <pre className="text-xs whitespace-pre-wrap font-mono">
              {viewing?.content || "(sem conteúdo extraído ainda)"}
            </pre>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
