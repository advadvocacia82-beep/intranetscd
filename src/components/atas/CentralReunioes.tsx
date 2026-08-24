import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDriveStatus, startDriveAuth } from "@/hooks/useGoogleDrive";
import { transcreverArquivo, limparLegenda } from "@/lib/transcreverAudio";
import { formatDuration } from "@/lib/mediaAudio";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";

import {
  CloudDownload, Loader2, RefreshCw, Video, Link2, Sparkles, Eye, FileText, CalendarDays, Clock,
} from "lucide-react";

interface MeetFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  createdTime?: string;
  webViewLink?: string;
  videoMediaMetadata?: { durationMillis?: string };
}

export interface AtaVinculada {
  id: string;
  titulo: string;
  conteudo_markdown: string;
  transcricao_original: string | null;
  google_drive_file_id: string | null;
}

async function proxy(op: string, params: Record<string, any> = {}) {
  const { data, error } = await supabase.functions.invoke("google-drive-proxy", { body: { op, params } });
  if (error) throw new Error(error.message || "Erro ao acessar o Google Drive");
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as any;
}

export default function CentralReunioes({
  atas,
  onVerAta,
}: {
  atas: AtaVinculada[];
  onVerAta: (ata: AtaVinculada) => void;
}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: status, isLoading: loadingStatus } = useDriveStatus();
  const conectado = !!status?.connected;

  const [processando, setProcessando] = useState<string | null>(null);
  const [fase, setFase] = useState("");
  const [progresso, setProgresso] = useState(0);
  const [transcricaoAberta, setTranscricaoAberta] = useState<AtaVinculada | null>(null);

  const { data, isLoading, refetch, isRefetching, error } = useQuery({
    queryKey: ["drive", "meet-recordings"],
    queryFn: () => proxy("meetRecordings") as Promise<{ folderFound: boolean; files: MeetFile[] }>,
    enabled: conectado,
    staleTime: 60_000,
  });

  const porFileId = useMemo(() => {
    const m = new Map<string, AtaVinculada>();
    for (const a of atas) if (a.google_drive_file_id) m.set(a.google_drive_file_id, a);
    return m;
  }, [atas]);

  const gravacoes = useMemo(() => {
    const files = (data?.files ?? []).filter((f) => /^video\//.test(f.mimeType || ""));
    return files.sort((a, b) => {
      const da = new Date(a.modifiedTime || a.createdTime || 0).getTime();
      const db = new Date(b.modifiedTime || b.createdTime || 0).getTime();
      return db - da;
    });
  }, [data]);

  const gerarAta = async (f: MeetFile) => {
    setProcessando(f.id);
    setProgresso(0);
    try {
      const duracao = Number(f.videoMediaMetadata?.durationMillis || 0)
        ? Math.round(Number(f.videoMediaMetadata!.durationMillis) / 1000)
        : null;

      setFase("Procurando transcrição no Drive...");
      const t = await proxy("meetTranscript", { fileId: f.id });
      let texto = "";

      if (t.hasTranscript) {
        texto = limparLegenda(String(t.text || ""));
      } else {
        setFase("Baixando a gravação...");
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/drive-media?fileId=${encodeURIComponent(f.id)}`,
          {
            headers: {
              Authorization: `Bearer ${session?.access_token}`,
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            },
          },
        );
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error((j as any)?.error || `Falha ao baixar a gravação (${res.status})`);
        }
        const blob = await res.blob();
        const file = new File([blob], f.name, { type: f.mimeType || "video/mp4" });
        texto = await transcreverArquivo(file, { onFase: setFase, onProgresso: setProgresso });
      }

      if (texto.trim().length < 40) throw new Error("Transcrição muito curta para gerar a ata");

      const dataReuniao = (f.modifiedTime || f.createdTime || new Date().toISOString()).slice(0, 10);
      const titulo = f.name.replace(/\.[^.]+$/, "");

      setFase("Gerando a ata com IA...");
      setProgresso(90);
      const { data: gen, error: genErr } = await supabase.functions.invoke("generate-meeting-minutes", {
        body: { transcricao: texto, titulo, data_reuniao: dataReuniao },
      });
      if (genErr) throw genErr;
      if ((gen as any)?.error) throw new Error((gen as any).error);

      const { error: insErr } = await supabase.from("atas_reuniao").insert({
        titulo,
        data_reuniao: dataReuniao,
        participantes: ((gen as any).participantes ?? []) as any,
        conteudo_markdown: (gen as any).markdown ?? "",
        transcricao_original: texto,
        origem: "google_drive",
        google_drive_file_id: f.id,
        google_drive_file_name: f.name,
        duracao_segundos: duracao,
        created_by: user?.id ?? null,
      } as any);
      if (insErr) throw insErr;

      await qc.invalidateQueries({ queryKey: ["atas_reuniao"] });
      toast.success("Ata gerada e vinculada à gravação");
    } catch (e: any) {
      console.error("[atas][central] gerarAta", e);
      toast.error(await getEdgeFunctionErrorMessage(e, "Falha ao gerar a ata desta reunião"));

    } finally {
      setProcessando(null);
      setFase("");
      setProgresso(0);
    }
  };

  if (loadingStatus) return <Skeleton className="h-28 rounded-2xl" />;

  if (!conectado) {
    return (
      <Card className="rounded-2xl">
        <CardContent className="p-8 text-center space-y-3">
          <CloudDownload className="h-9 w-9 mx-auto text-muted-foreground" />
          <p className="font-medium">Google Drive não conectado</p>
          <p className="text-sm text-muted-foreground">
            Conecte a conta do Google para listar automaticamente as gravações da pasta “Meet Recordings”.
          </p>
          <Button onClick={() => startDriveAuth().catch((e) => toast.error(e.message))}>
            <Link2 className="h-4 w-4 mr-2" /> Conectar Google Drive
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Central de reuniões</h2>
          <p className="text-xs text-muted-foreground">
            Gravações da pasta <span className="font-medium">Meet Recordings</span> — mais recentes primeiro
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isRefetching}>
          {isRefetching ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
          Atualizar reuniões
        </Button>
      </div>

      {processando && (
        <Card className="rounded-2xl border-primary/40">
          <CardContent className="p-4 space-y-2">
            <p className="text-sm font-medium flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> {fase || "Processando..."}
            </p>
            <Progress value={progresso} />
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      ) : error ? (
        <p className="text-sm text-destructive">{(error as Error).message}</p>
      ) : !data?.folderFound ? (
        <Card className="rounded-2xl">
          <CardContent className="p-8 text-center space-y-2">
            <Video className="h-9 w-9 mx-auto text-muted-foreground" />
            <p className="font-medium">Pasta “Meet Recordings” não encontrada</p>
            <p className="text-sm text-muted-foreground">
              Ela é criada automaticamente pelo Google Meet na primeira gravação.
            </p>
          </CardContent>
        </Card>
      ) : gravacoes.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            Nenhuma gravação encontrada na pasta.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {gravacoes.map((f) => {
            const ata = f.id ? porFileId.get(f.id) : undefined;
            const emProcesso = processando === f.id;
            const quando = f.modifiedTime || f.createdTime;
            const dur = Number(f.videoMediaMetadata?.durationMillis || 0);
            return (
              <Card key={f.id} className="rounded-2xl">
                <CardContent className="p-4 flex flex-wrap items-center gap-3">
                  <Video className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{f.name.replace(/\.[^.]+$/, "")}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {quando ? new Date(quando).toLocaleDateString("pt-BR") : "sem data"}
                      </span>
                      {quando && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {new Date(quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      )}
                      {dur > 0 && <span>{formatDuration(Math.round(dur / 1000))}</span>}
                    </div>
                  </div>

                  {emProcesso ? (
                    <Badge variant="secondary" className="gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" /> Processando...
                    </Badge>
                  ) : ata ? (
                    <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white">Ata gerada</Badge>
                  ) : (
                    <Badge variant="outline">Ata não gerada</Badge>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {ata ? (
                      <>
                        <Button size="sm" variant="outline" onClick={() => onVerAta(ata)}>
                          <Eye className="h-3.5 w-3.5 mr-1" /> Ver ata
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setTranscricaoAberta(ata)}>
                          <FileText className="h-3.5 w-3.5 mr-1" /> Ver transcrição
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" disabled={!!processando} onClick={() => gerarAta(f)}>
                        {emProcesso ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 mr-1" />}
                        Gerar ata
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!transcricaoAberta} onOpenChange={(o) => !o && setTranscricaoAberta(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Transcrição — {transcricaoAberta?.titulo}</DialogTitle></DialogHeader>
          <pre className="whitespace-pre-wrap text-xs font-mono rounded-xl border p-4 bg-muted/40">
            {transcricaoAberta?.transcricao_original || "Transcrição não disponível para esta ata."}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}
